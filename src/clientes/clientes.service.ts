import { getErrorMessage } from 'src/common/error-message';
import { Requester, userAccess } from 'src/auth/user-access';
import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { CreateClienteDto } from './dto/create-cliente.dto';
import { UpdateClienteDto } from './dto/update-cliente.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Cliente } from './entities/cliente.entity';
import { Equal, Repository } from 'typeorm';
import { Usuario } from 'src/usuarios/entities/usuario.entity';
import { MailService } from 'src/mail/mail.service';
import { Empresa } from 'src/empresas/entities/empresa.entity';

@Injectable()
export class ClientesService {
  constructor(
    @InjectRepository(Cliente)
    private clienteRepository: Repository<Cliente>,
    @InjectRepository(Usuario)
    private usuarioRepository: Repository<Usuario>,
    private readonly mailService: MailService,
    @InjectRepository(Empresa)
    private empresaRepository: Repository<Empresa>,
  ) {
    console.log('Servicios del cliente inicializados');
  }

  private validarEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private validarTelefonoEcuador(telefono: string): boolean {
    // Formato para Ecuador:
    // Móviles: empiezan con 09 y tienen 10 dígitos
    // Convencionales: empiezan con 02, 03, 04, etc. y tienen también 9 dígitos
    const telefonoRegex = /^(09\d{8}|0[2-7]\d{7})$/;
    return telefonoRegex.test(telefono);
  }

  async validateUserExists(email: string) {
    try {
      this.validarEmail(email);
      const usuario = await this.usuarioRepository.findOne({
        where: { email: email },
      });
      if (usuario) {
        return usuario;
      }
      return false;
    } catch (error) {
      console.error('Error al validar el usuario:', error);
      throw new InternalServerErrorException(
        'Error al validar el usuario' + getErrorMessage(error),
      );
    }
  }

  private generarContrasenaTemporal(length = 10): string {
    const chars =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < length; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }

  async create(createClienteDto: CreateClienteDto, email: string, empresaId: string | null) {
    if (!empresaId) {
      throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
    }
    try {
      const { id_empresa: _ignored, ...datos } = createClienteDto as CreateClienteDto & {
        id_empresa?: unknown;
      };
      const datosBase = { ...datos, id_empresa: { id_empresa: empresaId } as Empresa };
      const usuarioExistente = await this.validateUserExists(
        email,
      );
      if (!usuarioExistente) {
        if (!this.validarEmail(email)) {
          throw new BadRequestException('El email no es válido');
        }

        const tempPassword = this.generarContrasenaTemporal();
        const nuevoUsuario = this.usuarioRepository.create({
          email: email,
          contraseña: tempPassword,
        });

        const usuarioSave = await this.usuarioRepository.save(nuevoUsuario);
        // Enviar correo con la contraseña temporal
        await this.mailService.sendWelcomeWithTempPassword(
          usuarioSave.email,
          {
            contraseña: tempPassword,
          }
        );

        // Never return the freshly hashed password inside the cliente response
        const { contraseña, ...usuarioSinContraseña } = usuarioSave;
        const nuevoCliente = this.clienteRepository.create({
          ...datosBase,
          id_usuario: usuarioSinContraseña as Usuario,
        });
        const clienteSave = await this.clienteRepository.save(nuevoCliente);
        return clienteSave;
      }
      if (!this.validarEmail(email)) {
        throw new BadRequestException('El email no es válido');
      }

      const nuevoCliente = this.clienteRepository.create({
        ...datosBase,
        id_usuario: usuarioExistente,
      });
      const clienteSave = await this.clienteRepository.save(nuevoCliente);
      return clienteSave;
    } catch (error) {
      console.error('Error al crear el cliente:', error);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al crear el cliente');
    }
  }

  findAll(empresaId: string) {
    return this.clienteRepository.find({
      where: { id_empresa: Equal(empresaId) },
      relations: ['id_empresa', 'id_usuario'],
    });
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      const cliente = await this.clienteRepository.findOne({
        where: { id_cliente: id, id_empresa: Equal(empresaId) },
        relations: ['id_empresa'],
      });
      if (!cliente) {
        throw new NotFoundException('Cliente no encontrado');
      }
      return cliente;
    } catch (error) {
      console.error('Error al encontrar el cliente:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al encontrar el cliente');
    }
  }

  async update(id: string, updateClienteDto: UpdateClienteDto, empresaId: string | null) {
    try {
      const cliente = await this.clienteRepository.findOne({
        where: { id_cliente: id, id_empresa: Equal(empresaId) },
      });
      if (!cliente) {
        throw new NotFoundException('Cliente no encontrado');
      }
      // The usuario link is fixed at creation; staff cannot re-point it to another account.
      const { id_empresa: _ignored, id_usuario: _usuario, ...rest } = updateClienteDto as UpdateClienteDto & {
        id_empresa?: unknown;
      };
      this.clienteRepository.merge(cliente, rest);
      return await this.clienteRepository.save(cliente);
    } catch (error) {
      console.error('Error al actualizar el cliente:', error);
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      throw new InternalServerErrorException('Error al actualizar el cliente');
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const cliente = await this.clienteRepository.findOne({
        where: { id_cliente: id, id_empresa: Equal(empresaId) },
      });
      if (!cliente) {
        throw new NotFoundException('Cliente no encontrado');
      }
      return await this.clienteRepository.remove(cliente);
    } catch (error) {
      console.error('Error al eliminar el cliente:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al eliminar el cliente');
    }
  }

  async obtenerMascotasPorCliente(id: string, empresaId: string | null) {
    try {
      const cliente = await this.clienteRepository.findOne({
        where: { id_cliente: id, id_empresa: Equal(empresaId) },
        relations: ['id_usuario', 'id_usuario.mascotas'],
      });
      if (!cliente) {
        throw new NotFoundException('Cliente no encontrado');
      }
      return cliente.id_usuario?.mascotas ?? [];
    } catch (error) {
      console.error('Error al obtener las mascotas del cliente:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Error al obtener las mascotas del cliente',
      );
    }
  }

  async FindByUserId(id_usuario: string, requester: Requester) {
    try {
      const access = userAccess(requester, id_usuario);
      if (!access) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const usuario = await this.usuarioRepository.findOne({
        where: { id_usuario: id_usuario },
        relations: ['clientes', 'clientes.id_empresa'],
      });
      if (!usuario) {
        throw new NotFoundException('Usuario no encontrado');
      }
      if (access === 'staff') {
        return usuario.clientes.filter((c) => c.id_empresa?.id_empresa === requester.empresaId);
      }
      return usuario.clientes;
    } catch (error) {
      console.error('Error al encontrar el cliente por ID de usuario:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Error al encontrar el cliente por ID de usuario',
      );
    }
  }

  async FindByEmail(email: string, empresaId: string | null, requestedEmpresaId?: string) {
    try {
      if (
        !empresaId ||
        (requestedEmpresaId !== undefined && requestedEmpresaId !== empresaId)
      ) {
        throw new NotFoundException('Empresa no encontrada');
      }
      const usuario = await this.usuarioRepository.findOne({
        where: { email: email },
      });
      if (!usuario) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const empresa = await this.empresaRepository.findOne({
        where: { id_empresa: empresaId },
      });
      if (!empresa) {
        throw new NotFoundException('Empresa no encontrada');
      }
      // Verifica si el usuario pertenece a la empresa
      const cliente = await this.clienteRepository.findOne({
        where: { id_usuario: usuario, id_empresa: empresa },
        relations: ['id_usuario', 'id_usuario.mascotas'],
      });
      if (!cliente) {
        throw new NotFoundException('Cliente no encontrado para este usuario y empresa');
      }
      return cliente;
    } catch (error) {
      console.error('Error al encontrar el usuario por email:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException(
        'Error al encontrar el usuario por email',
      );
    }
  }
}
